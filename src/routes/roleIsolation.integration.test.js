import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../app.js';
import { prisma } from '../config/db.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const makeToken = (userId, role, wholesalerId = null) =>
  jwt.sign(
    {
      userId,
      role,
      ...(wholesalerId ? { wholesalerId } : {}),
    },
    process.env.JWT_SECRET
  );

const cleanupFixture = async (fixture) => {
  if (!fixture) return;

  if (fixture.productIds?.length) {
    await prisma.review.deleteMany({ where: { productId: { in: fixture.productIds } } });
    await prisma.inventoryLog.deleteMany({ where: { productId: { in: fixture.productIds } } });
    await prisma.product.deleteMany({ where: { id: { in: fixture.productIds } } });
  }

  if (fixture.wholesalerIds?.length) {
    await prisma.wholesaler.deleteMany({ where: { id: { in: fixture.wholesalerIds } } });
  }

  if (fixture.userIds?.length) {
    await prisma.cart.deleteMany({ where: { userId: { in: fixture.userIds } } });
    await prisma.b2BCart.deleteMany({ where: { userId: { in: fixture.userIds } } });
    await prisma.businessProfile.deleteMany({ where: { userId: { in: fixture.userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: fixture.userIds } } });
  }
};

test('Strict Customer/Wholesaler role isolation across portals, APIs, JWTs, and DB triggers', async () => {
  const tag = `iso-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const passwordPlain = 'StrictPass@123';
  const passwordHash = await bcrypt.hash(passwordPlain, 10);

  const customerUser = await prisma.user.create({
    data: {
      name: 'Isolation Customer',
      email: `${tag}-customer@example.com`,
      password: passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
    },
  });

  const wholesalerUser = await prisma.user.create({
    data: {
      name: 'Isolation Wholesaler',
      email: `${tag}-wholesaler@example.com`,
      password: passwordHash,
      role: 'WHOLESALER',
      emailVerified: true,
      wholesalerProfile: {
        create: {
          businessName: `Isolation Wholesale ${tag}`,
          businessPhone: '9876543210',
          businessAddress: '100 Market Street',
          onboardingStatus: 'APPROVED',
        },
      },
    },
    include: { wholesalerProfile: true },
  });

  const otherWholesalerUser = await prisma.user.create({
    data: {
      name: 'Other Wholesaler',
      email: `${tag}-other-wholesaler@example.com`,
      password: passwordHash,
      role: 'WHOLESALER',
      emailVerified: true,
      wholesalerProfile: {
        create: {
          businessName: `Other Wholesale ${tag}`,
          businessPhone: '9876543211',
          businessAddress: '200 Market Street',
          onboardingStatus: 'APPROVED',
        },
      },
    },
    include: { wholesalerProfile: true },
  });

  const product = await prisma.product.create({
    data: {
      wholesalerId: wholesalerUser.wholesalerProfile.id,
      name: `Isolation Product ${tag}`,
      price: 100,
      costPrice: 60,
      currentStock: 20,
      minStock: 2,
    },
  });

  const fixture = {
    userIds: [customerUser.id, wholesalerUser.id, otherWholesalerUser.id],
    wholesalerIds: [wholesalerUser.wholesalerProfile.id, otherWholesalerUser.wholesalerProfile.id],
    productIds: [product.id],
  };

  try {
    // 1. Customer logs into Customer portal -> Allowed
    const custOk = await request(app).post('/api/auth/customer/login').send({
      email: customerUser.email,
      password: passwordPlain,
    });
    assert.equal(custOk.status, 200);
    assert.equal(custOk.body.user.role, 'CUSTOMER');

    // 2. Customer logs into Wholesaler portal -> Rejected
    const custWrongPortal = await request(app).post('/api/auth/wholesaler/login').send({
      email: customerUser.email,
      password: passwordPlain,
    });
    assert.equal(custWrongPortal.status, 403);
    assert.equal(custWrongPortal.body.error, 'Your account is registered as a Customer. Please use the correct login portal.');

    // 3. Wholesaler logs into Wholesaler portal -> Allowed
    const whOk = await request(app).post('/api/auth/wholesaler/login').send({
      email: wholesalerUser.email,
      password: passwordPlain,
    });
    assert.equal(whOk.status, 200);
    assert.equal(whOk.body.user.role, 'WHOLESALER');

    // 4. Wholesaler logs into Customer portal -> Rejected
    const whWrongPortal = await request(app).post('/api/auth/customer/login').send({
      email: wholesalerUser.email,
      password: passwordPlain,
    });
    assert.equal(whWrongPortal.status, 403);
    assert.equal(whWrongPortal.body.error, 'Your account is registered as a Wholesaler. Please use the correct login portal.');

    const customerToken = makeToken(customerUser.id, 'CUSTOMER');
    const wholesalerToken = makeToken(wholesalerUser.id, 'WHOLESALER', wholesalerUser.wholesalerProfile.id);
    const otherWholesalerToken = makeToken(otherWholesalerUser.id, 'WHOLESALER', otherWholesalerUser.wholesalerProfile.id);

    // 5. Customer modifies role through API -> Rejected
    const custMutateRole = await request(app).put('/api/auth/profile').set('Authorization', `Bearer ${customerToken}`).send({ role: 'WHOLESALER' });
    assert.equal(custMutateRole.status, 403);

    // 6. Wholesaler modifies role through API -> Rejected
    const whMutateRole = await request(app).put('/api/auth/profile').set('Authorization', `Bearer ${wholesalerToken}`).send({ role: 'CUSTOMER' });
    assert.equal(whMutateRole.status, 403);

    // 7. Customer accesses Wholesaler APIs -> Forbidden
    const customerToWholesalerEndpoints = [
      ['get', '/api/products'],
      ['get', '/api/inventory'],
      ['get', '/api/ledger/hub'],
      ['get', '/api/subscriptions/me'],
      ['get', '/api/b2b/wholesaler/buyers'],
      ['get', '/api/payouts/wholesaler/summary'],
      ['put', '/api/orders/nonexistent-id/status'],
    ];
    for (const [method, path] of customerToWholesalerEndpoints) {
      const res = await request(app)[method](path).set('Authorization', `Bearer ${customerToken}`).send({});
      assert.equal(res.status, 403, `Expected 403 for CUSTOMER on ${method.toUpperCase()} ${path}`);
    }

    // 8. Wholesaler accesses Customer APIs -> Forbidden
    const wholesalerToCustomerEndpoints = [
      ['get', '/api/cart'],
      ['get', '/api/addresses'],
      ['get', '/api/b2b-cart'],
      ['post', '/api/b2b/register'],
      ['post', '/api/b2b/rfq'],
      ['get', '/api/ledger/my-ledger'],
      ['get', '/api/interactions/wishlist'],
      ['get', '/api/recommendations/user'],
      ['post', '/api/orders/checkout'],
      ['post', `/api/products/${product.id}/reviews`],
    ];
    for (const [method, path] of wholesalerToCustomerEndpoints) {
      const res = await request(app)[method](path).set('Authorization', `Bearer ${wholesalerToken}`).send({});
      assert.equal(res.status, 403, `Expected 403 for WHOLESALER on ${method.toUpperCase()} ${path}`);
    }

    // 9. Registration blocks privileged/arbitrary role injection
    const badReg = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Escalation Test',
        email: `${tag}-escalate@example.com`,
        password: passwordPlain,
        role: 'SUPER_ADMIN',
      });
    assert.equal(badReg.status, 400);

    // 10. Manipulated / mismatched JWT role or tenant claims -> Rejected
    const spoofedRoleToken = makeToken(customerUser.id, 'WHOLESALER');
    const spoofRes = await request(app).get('/api/products').set('Authorization', `Bearer ${spoofedRoleToken}`);
    assert.equal(spoofRes.status, 403);

    const forgedJwt = `${customerToken.slice(0, -4)}AAAA`;
    const forgedRes = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${forgedJwt}`);
    assert.equal(forgedRes.status, 403);

    const spoofedTenantToken = makeToken(wholesalerUser.id, 'WHOLESALER', otherWholesalerUser.wholesalerProfile.id);
    const spoofedTenantRes = await request(app).get('/api/products').set('Authorization', `Bearer ${spoofedTenantToken}`);
    assert.equal(spoofedTenantRes.status, 403);

    // 11. Cross-tenant isolation: another wholesaler cannot modify product owned by wholesalerUser
    const crossTenantProductUpdate = await request(app).put(`/api/products/${product.id}`).set('Authorization', `Bearer ${otherWholesalerToken}`).send({ name: 'Hijacked', price: 999 });
    assert.equal(crossTenantProductUpdate.status, 404);

    // 12. Database-level immutability triggers
    await assert.rejects(prisma.$executeRaw`UPDATE "User" SET "role" = 'WHOLESALER' WHERE "id" = ${customerUser.id}`, /Account role is immutable/i);
    await assert.rejects(
      prisma.wholesaler.create({
        data: {
          userId: customerUser.id,
          businessName: 'Illegal Wholesaler Profile',
        },
      }),
      /Only WHOLESALER accounts/i
    );
    await assert.rejects(
      prisma.cart.create({
        data: {
          userId: wholesalerUser.id,
        },
      }),
      /Only CUSTOMER accounts/i
    );
  } finally {
    await cleanupFixture(fixture);
  }
});

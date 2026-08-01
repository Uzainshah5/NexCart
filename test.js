import { prisma } from './src/config/db.js';

console.log('blacklistedToken:', prisma.blacklistedToken);
console.log('emailOTP:', prisma.emailOTP);
console.log('user:', prisma.user);

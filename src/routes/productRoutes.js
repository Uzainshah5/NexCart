import express from 'express';
import { getProductById, addReview, createProduct, getProducts, getMarketplaceProducts, updateProduct } from '../controllers/productController.js';
import { authenticate, optionalAuthenticate, requireCustomer, requireOperationalWholesaler, requireWholesaler } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', authenticate, requireWholesaler, getProducts);
router.post('/', authenticate, requireWholesaler, requireOperationalWholesaler, createProduct);
router.get('/marketplace', optionalAuthenticate, getMarketplaceProducts);
router.get('/:id', optionalAuthenticate, getProductById);
router.put('/:id', authenticate, requireWholesaler, requireOperationalWholesaler, updateProduct);
router.post('/:id/reviews', authenticate, requireCustomer, addReview);

export default router;

import express from 'express';
import { authenticate, requireRoles } from '../middlewares/authMiddleware.js';
import { extractAuthToken } from '../utils/authCookies.js';

const router = express.Router();

const getAiServiceBaseUrl = () => (process.env.AI_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');

const forwardToAiService = async (req, res, targetPath) => {
  const token = extractAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  const upstreamUrl = new URL(`${getAiServiceBaseUrl()}${targetPath}`);
  for (const [key, value] of Object.entries(req.query || {})) {
    if (value !== undefined && value !== null) {
      upstreamUrl.searchParams.set(key, String(value));
    }
  }

  try {
    const fetchOptions = {
      method: req.method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(req.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(req.method !== 'GET' ? { body: JSON.stringify(req.body || {}) } : {}),
    };

    const upstreamRes = await fetch(upstreamUrl, fetchOptions);
    const contentType = upstreamRes.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await upstreamRes.json() : await upstreamRes.text();

    return res.status(upstreamRes.status).send(payload);
  } catch (error) {
    console.error('AI SERVICE PROXY ERROR:', error);
    return res.status(502).json({
      error: 'AI advisor service is currently unavailable. Please try again shortly.',
    });
  }
};

router.use(authenticate);

router.get('/history', requireRoles('WHOLESALER'), (req, res) => forwardToAiService(req, res, '/history'));
router.post('/chat', requireRoles('WHOLESALER'), (req, res) => forwardToAiService(req, res, '/chat'));
router.post('/ingest', requireRoles('SUPER_ADMIN'), (req, res) => forwardToAiService(req, res, '/ingest'));

export default router;


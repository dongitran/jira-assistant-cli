import { Router } from 'express';
import { healthCheck, apiInfo } from '../controllers/healthController';

const router = Router();

// GET /health - Health check endpoint
router.get('/', healthCheck);

// GET /api/info - API information
router.get('/info', apiInfo);

export default router;
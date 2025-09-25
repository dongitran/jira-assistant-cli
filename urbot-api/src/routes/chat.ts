import { Router } from 'express';
import { streamChat, getChatHistory, clearChatHistory } from '../controllers/chatController';
import { authenticateUrBotKey, requireAuth } from '../middleware/auth';
import { validateChatMessage, validateSessionId } from '../middleware/validation';

const router = Router();

// Apply authentication middleware to all chat routes
router.use(authenticateUrBotKey);
router.use(requireAuth);

// POST /api/chat/stream - Stream chat with AI
router.post('/stream', validateChatMessage, streamChat);

// GET /api/chat/history/:sessionId - Get chat history for a session
router.get('/history/:sessionId', validateSessionId, getChatHistory);

// DELETE /api/chat/history/:sessionId - Clear chat history for a session
router.delete('/history/:sessionId', validateSessionId, clearChatHistory);

export default router;
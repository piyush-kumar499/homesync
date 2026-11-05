import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { getUploadUrl, deleteFile } from '../lib/storage';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

router.post('/presign', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { fileType, context } = req.body;
    if (!fileType) { res.status(400).json({ error: 'fileType is required' }); return; }

    const ext = fileType.split('/')[1] || 'jpg';
    const prefix = context || 'general';
    const fileKey = `${prefix}/${uuidv4()}.${ext}`;

    const uploadUrl = await getUploadUrl(fileKey, fileType);
    res.json({ uploadUrl, fileKey });
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate upload URL' });
  }
});

export default router;

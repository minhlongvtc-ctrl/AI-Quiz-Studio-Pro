const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const env = require('../config/env');
const { query, queryOne, newId, seedDefaultTemplateQuiz } = require('../db/database');
const {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth
} = require('../middleware/auth');
const { clearAdminMfaCookie } = require('../services/adminSecurity');

const router = express.Router();

const registerSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.'),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên (ít nhất 2 ký tự).').max(80)
});

const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.')
});

router.post('/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await queryOne('SELECT id FROM users WHERE email = $1', [email]);
    if (existing) {
      return res.status(409).json({ error: 'Email này đã được đăng ký. Vui lòng đăng nhập.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const id = newId('usr');
    const now = new Date().toISOString();
    // Bảo mật tối cao: mọi đăng ký qua HTTP luôn có role = 'user' (không bao giờ tự phong admin)
    const role = 'user';

    await query(
      'INSERT INTO users (id, email, password_hash, full_name, role, wallet_balance, created_at) VALUES ($1, $2, $3, $4, $5, 0, $6)',
      [id, email, passwordHash, parsed.data.fullName, role, now]
    );

    // Seed 1 sample quiz so new users can test Host/Play immediately
    await seedDefaultTemplateQuiz(id);

    const user = { id, email, fullName: parsed.data.fullName, role, walletBalance: 0, createdAt: now };
    const token = signToken(user);
    setAuthCookie(res, token);

    return res.status(201).json({ ok: true, user });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Không thể tạo tài khoản. Vui lòng thử lại.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    }

    const email = parsed.data.email.toLowerCase();
    const row = await queryOne(
      'SELECT id, email, password_hash, full_name, role, wallet_balance, is_locked, created_at FROM users WHERE email = $1',
      [email]
    );

    if (!row) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }
    if (row.is_locked) {
      return res.status(403).json({ error: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.' });
    }

    const match = await bcrypt.compare(parsed.data.password, row.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }

    const user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role || 'user',
      walletBalance: Number(row.wallet_balance) || 0,
      createdAt: row.created_at
    };
    const token = signToken(user);
    setAuthCookie(res, token);

    return res.json({ ok: true, user });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Lỗi đăng nhập. Vui lòng thử lại.' });
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  clearAdminMfaCookie(res);
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ ok: true, user: req.user });
});

module.exports = router;

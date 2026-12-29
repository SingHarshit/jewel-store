import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.string().optional().default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:5432/heirest_jewelry?schema=public'),
  JWT_SECRET: z.string().min(10).default('heirest-super-secret-2026'),
  REDIS_URL: z.string().optional().default('redis://localhost:6379'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_CALLBACK_URL: z.string().url(),
  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),
  RAZORPAY_KEY_ID: z.string().default('rzp_test_HeirestDemoKey2026'),
  RAZORPAY_KEY_SECRET: z.string().default('heirest_razorpay_test_secret_2026'),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('heirest_webhook_secret_2026'),
  ALLOW_DEMO_AUTH: z.string().optional().default('false'),
  SMTP_HOST: z.string().optional().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(465),
  SMTP_SECURE: z.string().optional().default('true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),
  ORDER_NOTIFICATION_EMAIL: z.string().email().optional().default('Helioraelan.pvt.ltd@gmail.com'),
  WHATSAPP_OFFICIAL_NUMBER: z.string().optional().default('917878894597'),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_API_VERSION: z.string().optional().default('v21.0'),
  WHATSAPP_TEMPLATE_NAME: z.string().optional().default(''),
  WHATSAPP_TEMPLATE_LANG: z.string().optional().default('en')
});

export const env = schema.parse(process.env);

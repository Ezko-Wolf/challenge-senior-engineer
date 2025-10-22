import { registerAs } from '@nestjs/config';

export default registerAs('externalApi', () => ({
  baseUrl:
    process.env.EXTERNAL_API_BASE_URL || 'http://localhost:4010/todolists',
  timeout: parseInt(process.env.EXTERNAL_API_TIMEOUT || '10000', 10),
  retryAttempts: parseInt(process.env.EXTERNAL_API_RETRY_ATTEMPTS || '3', 10),
  retryDelay: parseInt(process.env.EXTERNAL_API_RETRY_DELAY || '1000', 10),
}));

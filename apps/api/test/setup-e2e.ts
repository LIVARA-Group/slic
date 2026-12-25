process.env.NODE_ENV = 'test';
process.env.RESEND_API_KEY ??= 're_test_api_key';
process.env.MAIL_FROM ??= 'SLIC <test@example.com>';
process.env.RECOVERY_PHRASE_SECRET ??=
  '0000000000000000000000000000000000000000000000000000000000000000';

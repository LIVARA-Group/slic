function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function renderVerificationTemplate(
  verificationUrl: string,
): string {
  const safeUrl = escapeHtml(verificationUrl);

  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Verify your SLIC email</title>
      </head>
      <body>
        <main>
          <h1>Verify your email address</h1>

          <p>
            Welcome to SLIC. Please verify your email address
            to continue with your registration.
          </p>

          <p>
            <a href="${safeUrl}">
              Verify email address
            </a>
          </p>

          <p>
            If you did not create a SLIC account, you can ignore this email.
          </p>
        </main>

        <footer>
          <p>SLIC — Structure, Life, Information, Complexity.</p>
        </footer>
      </body>
    </html>
  `;
}

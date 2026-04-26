import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * Send verification email with Resend
 * @param {string} email - Recipient email
 * @param {string} token - Verification token (raw, not hashed)
 */
const sendVerificationEmail = async (email, token) => {
    const verifyUrl = `${process.env.CLIENT_URL}/auth/verify-email/${token}`;

    try {
        const response = await resend.emails.send({
            from: `${process.env.RESEND_FROM_NAME} <${process.env.RESEND_FROM_EMAIL}>`,
            to: email,
            subject: "Verify your email address",
            html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background-color: #f4f4f4; padding: 20px; border-radius: 5px 5px 0 0; }
              .content { background-color: #fff; padding: 20px; border: 1px solid #ddd; }
              .footer { background-color: #f4f4f4; padding: 10px; border-radius: 0 0 5px 5px; text-align: center; font-size: 12px; color: #666; }
              .button { display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px; margin-top: 20px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>Welcome to DigiWrapper!</h1>
              </div>
              <div class="content">
                <p>Hi there,</p>
                <p>Thank you for registering. Please verify your email address to activate your account.</p>
                <a href="${verifyUrl}" class="button">Verify Email</a>
                <p style="margin-top: 20px; font-size: 14px; color: #666;">
                  Or copy this link: <br>
                  <code>${verifyUrl}</code>
                </p>
                <p style="margin-top: 20px; color: #999; font-size: 13px;">
                  This link expires in 24 hours.
                </p>
              </div>
              <div class="footer">
                <p>&copy; ${new Date().getFullYear()} DigiWrapper. All rights reserved.</p>
              </div>
            </div>
          </body>
        </html>
      `,
        });

        return response;
    } catch (error) {
        console.error("Failed to send verification email:", error);
        throw error;
    }
};

/**
 * Send password reset email with Resend
 * @param {string} email - Recipient email
 * @param {string} token - Reset password token (raw, not hashed)
 */
const sendResetPasswordEmail = async (email, token) => {
    const resetUrl = `${process.env.CLIENT_URL}/auth/reset-password/${token}`;

    try {
        const response = await resend.emails.send({
            from: `${process.env.RESEND_FROM_NAME} <${process.env.RESEND_FROM_EMAIL}>`,
            to: email,
            subject: "Reset your password",
            html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background-color: #f4f4f4; padding: 20px; border-radius: 5px 5px 0 0; }
              .content { background-color: #fff; padding: 20px; border: 1px solid #ddd; }
              .footer { background-color: #f4f4f4; padding: 10px; border-radius: 0 0 5px 5px; text-align: center; font-size: 12px; color: #666; }
              .button { display: inline-block; padding: 12px 24px; background-color: #dc3545; color: white; text-decoration: none; border-radius: 5px; margin-top: 20px; }
              .warning { background-color: #fff3cd; border: 1px solid #ffc107; padding: 10px; border-radius: 5px; margin-top: 20px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>Password Reset Request</h1>
              </div>
              <div class="content">
                <p>Hi,</p>
                <p>We received a request to reset your password. Click the button below to set a new password.</p>
                <a href="${resetUrl}" class="button">Reset Password</a>
                <p style="margin-top: 20px; font-size: 14px; color: #666;">
                  Or copy this link: <br>
                  <code>${resetUrl}</code>
                </p>
                <div class="warning">
                  <p><strong>⚠️ Security Note:</strong> This link expires in 15 minutes. If you didn't request this, please ignore this email or contact support.</p>
                </div>
              </div>
              <div class="footer">
                <p>&copy; ${new Date().getFullYear()} DigiWrapper. All rights reserved.</p>
              </div>
            </div>
          </body>
        </html>
      `,
        });

        return response;
    } catch (error) {
        console.error("Failed to send reset password email:", error);
        throw error;
    }
};

export { sendVerificationEmail, sendResetPasswordEmail };

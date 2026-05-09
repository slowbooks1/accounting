import { createTransport, type Transporter } from 'nodemailer'

interface EmailMessage {
  to: string
  subject: string
  body: string
  html?: string
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>
}

interface EmailResult {
  success: boolean
  messageId?: string
  provider: string
}

interface EmailProvider {
  name: string
  send(message: EmailMessage): Promise<EmailResult>
}

class ConsoleEmailProvider implements EmailProvider {
  name = 'console'
  async send(message: EmailMessage): Promise<EmailResult> {
    const id = crypto.randomUUID().replace(/-/g, '').substring(0, 12)
    console.log(`[EMAIL] To: ${message.to} | Subject: ${message.subject} | ID: ${id}`)
    console.log(`[EMAIL] Body: ${message.body.substring(0, 200)}`)
    if (message.attachments?.length) console.log(`[EMAIL] Attachments: ${message.attachments.map(a => a.filename).join(', ')}`)
    return { success: true, messageId: id, provider: 'console' }
  }
}

class SmtpEmailProvider implements EmailProvider {
  name = 'smtp'
  private transporter: Transporter

  constructor() {
    if (!process.env.SMTP_FROM) {
      console.warn('[EMAIL] SMTP_FROM env var not set, using default noreply@slowbooks.co')
    }
    this.transporter = createTransport({
      host: process.env.SMTP_HOST ?? 'localhost',
      port: parseInt(process.env.SMTP_PORT ?? '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS ?? '',
      } : undefined,
    })
  }

  async send(message: EmailMessage): Promise<EmailResult> {
    const info = await this.transporter.sendMail({
      from: process.env.SMTP_FROM ?? 'noreply@slowbooks.co',
      to: message.to,
      subject: message.subject,
      text: message.body,
      html: message.html,
      attachments: message.attachments?.map(a => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    })
    return { success: true, messageId: info.messageId, provider: 'smtp' }
  }
}

function createProvider(): EmailProvider {
  if (process.env.SMTP_HOST) return new SmtpEmailProvider()
  return new ConsoleEmailProvider()
}

export function createEmailService(provider?: EmailProvider) {
  const emailProvider = provider ?? createProvider()

  return {
    get providerName() { return emailProvider.name },

    async sendInvoice(to: string, invoiceNumber: string, customerName: string, amount: string, dueDate: string, pdfAttachment?: Buffer) {
      const attachments = pdfAttachment ? [{ filename: `${invoiceNumber}.pdf`, content: pdfAttachment, contentType: 'application/pdf' }] : undefined
      return emailProvider.send({
        to,
        subject: `Invoice ${invoiceNumber} from SlowBooks`,
        body: `Dear ${customerName},\n\nPlease find attached invoice ${invoiceNumber} for ${amount}.\n\nDue date: ${dueDate}\n\nThank you for your business.\n\nSlowBooks`,
        html: `<p>Dear ${customerName},</p><p>Please find attached invoice <strong>${invoiceNumber}</strong> for <strong>${amount}</strong>.</p><p>Due date: ${dueDate}</p><p>Thank you for your business.</p><p>SlowBooks</p>`,
        attachments,
      })
    },

    async sendReminder(to: string, invoiceNumber: string, customerName: string, amount: string, dueDate: string, daysOffset: number) {
      const isOverdue = daysOffset > 0
      const subject = isOverdue
        ? `Payment Overdue: Invoice ${invoiceNumber}`
        : `Payment Reminder: Invoice ${invoiceNumber} due ${dueDate}`
      const body = isOverdue
        ? `Dear ${customerName},\n\nThis is a reminder that invoice ${invoiceNumber} for ${amount} was due on ${dueDate} and is now ${daysOffset} day(s) overdue.\n\nPlease arrange payment at your earliest convenience.\n\nThank you,\nSlowBooks`
        : `Dear ${customerName},\n\nThis is a friendly reminder that invoice ${invoiceNumber} for ${amount} is due on ${dueDate}.\n\nThank you for your business.\n\nSlowBooks`
      return emailProvider.send({ to, subject, body })
    },

    async sendStatement(to: string, customerName: string, periodStart: string, periodEnd: string, balance: string, pdfAttachment?: Buffer) {
      const attachments = pdfAttachment ? [{ filename: `statement_${periodStart}_${periodEnd}.pdf`, content: pdfAttachment, contentType: 'application/pdf' }] : undefined
      return emailProvider.send({
        to,
        subject: `Account Statement - ${periodStart} to ${periodEnd}`,
        body: `Dear ${customerName},\n\nPlease find your account statement for the period ${periodStart} to ${periodEnd}.\n\nCurrent balance: ${balance}\n\nThank you,\nSlowBooks`,
        attachments,
      })
    },

    async sendRaw(message: EmailMessage) {
      return emailProvider.send(message)
    },
  }
}

export type EmailService = ReturnType<typeof createEmailService>

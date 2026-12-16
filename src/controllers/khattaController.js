import { generateText, Output } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const purchaseInvoiceSchema = z.object({
  invoiceNumber: z.string().nullable().describe('Invoice number, or null if not found'),
  invoiceDate: z.string().nullable().describe('Date in YYYY-MM-DD format, or null'),
  dueDate: z.string().nullable().describe('Due date in YYYY-MM-DD format, or null'),
  supplierName: z.string().nullable().describe('Supplier business name, or null'),
  supplierEmail: z.string().nullable().describe('Supplier email, or null'),
  supplierPhone: z.string().nullable().describe('Supplier phone number, or null'),
  currency: z.string().nullable().describe('Currency code like INR, or null'),
  subtotal: z.number().nullable().describe('Amount before tax and discount, or null'),
  taxAmount: z.number().nullable().describe('Total tax amount, or null'),
  discount: z.number().nullable().describe('Total discount, or null'),
  totalAmount: z.number().describe('Grand total amount of the invoice'),
  items: z
    .array(
      z.object({
        name: z.string().describe('Name of the product or item'),
        quantity: z.number().min(0).describe('Quantity purchased'),
        unit: z.string().nullable().describe('Unit like kg, pcs, box, or null'),
        unitPrice: z.number().min(0).describe('Unit price of the item'),
        total: z.number().describe('Line total for this item'),
      })
    )
    .describe('List of individual line items purchased'),
});

const getVisionModel = () => {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (!geminiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const google = createGoogleGenerativeAI({ apiKey: geminiKey });
  return google((process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim());
};

const extractStructuredFromImage = async ({ image, prompt, schema }) => {
  const mediaType = image.match(/^data:(image\/[^;]+);base64,/)?.[1] || 'image/jpeg';
  const data = image.replace(/^data:image\/[^;]+;base64,/, '');

  const { output } = await generateText({
    model: getVisionModel(),
    output: Output.object({ schema }),
    temperature: 0.1,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'file', data, mediaType },
        ],
      },
    ],
  });

  return output;
};

export const processPurchaseInvoice = async (req, res) => {
  try {
    const { image } = req.body;
    if (!image) return res.status(400).json({ error: 'No image provided' });

    const data = await extractStructuredFromImage({
      image,
      schema: purchaseInvoiceSchema,
      prompt: 'Analyze this purchase invoice image and extract the invoice and line-item details.',
    });

    res.status(200).json(data);
  } catch (error) {
    console.error('AI PURCHASE INVOICE SCAN ERROR:', error);
    res.status(500).json({ error: 'AI Error' });
  }
};

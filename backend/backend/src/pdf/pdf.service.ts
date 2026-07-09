import { Injectable, BadRequestException } from '@nestjs/common';
import { LlmService } from '../llm/llm.services';

const REQUIRED_SECTIONS = [
  'Personal Information',
  'Occupation Details',
  'Health Information',
  'Insurance Coverage',
  'Nominee Details',
];

@Injectable()
export class PdfService {
  constructor(private readonly llmService: LlmService) {}

  async processPdf(file: Express.Multer.File) {
    console.log('=================================================');
    console.log('PDF PROCESS STARTED');
    console.log('=================================================');

    console.log('FILE NAME:', file.originalname);
    console.log('FILE SIZE:', file.size);
    console.log('MIME TYPE:', file.mimetype);

    let rawText = '';

    try {
      console.log('Loading pdf-parse...');

      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const pdfParse = require('pdf-parse');

      console.log('pdfParse typeof =', typeof pdfParse);
      console.log('pdfParse value =', pdfParse);

      console.log('Starting PDF extraction...');

      let parsed: any;

      // Try all possible export styles
      if (typeof pdfParse === 'function') {
        console.log('Using direct function export');
        parsed = await pdfParse(file.buffer);
      } else if (pdfParse.default) {
        console.log('Using default export');
        parsed = await pdfParse.default(file.buffer);
      } else if (pdfParse.PDFParse) {
        console.log('Using PDFParse export');
        parsed = await pdfParse.PDFParse(file.buffer);
      } else {
        console.log('Unknown export structure');
        console.log(Object.keys(pdfParse));

        throw new Error(
          `Unsupported pdf-parse export structure: ${JSON.stringify(
            Object.keys(pdfParse),
          )}`,
        );
      }

      console.log('PDF extraction successful');

      rawText = parsed?.text ?? '';

      console.log('TEXT LENGTH:', rawText.length);

      console.log('FIRST 500 CHARS:');
      console.log('------------------------------------');
      console.log(rawText.substring(0, 500));
      console.log('------------------------------------');
    } catch (err) {
      console.error('=====================================');
      console.error('PDF PARSE ERROR');
      console.error('=====================================');
      console.error(err);

      throw new BadRequestException(
        'Could not read the PDF. Make sure it is not password-protected.',
      );
    }

    if (!rawText || rawText.trim().length < 50) {
      console.error('PDF TEXT TOO SHORT');
      console.error('Length:', rawText.length);

      throw new BadRequestException(
        'The PDF appears to be empty or is a scanned image. Please use a text-based PDF.',
      );
    }

    console.log('Checking template sections...');

    const missingSections = REQUIRED_SECTIONS.filter(
      (section) =>
        !rawText.toLowerCase().includes(section.toLowerCase()),
    );

    if (missingSections.length > 0) {
      console.error('TEMPLATE VALIDATION FAILED');
      console.error('Missing Sections:', missingSections);

      throw new BadRequestException(
        `PDF does not match the required HealthShield template. Missing sections: ${missingSections.join(
          ', ',
        )}`,
      );
    }

    console.log('Template validation passed');

    try {
      console.log('Calling Gemini/Groq...');

      const llmResult =
        await this.llmService.extractFieldsFromPdf(rawText);

      console.log('LLM SUCCESS');
      console.log(
        'Provider:',
        llmResult?.llmProvider ?? 'unknown',
      );

      return {
        formatValid: true,
        fields: llmResult.fields,
        summary: llmResult.summary,
        aiVerification: llmResult.aiVerification,
        llmProvider: llmResult.llmProvider,
        fallbackUsed: llmResult.fallbackUsed,
      };
    } catch (err) {
      console.error('=====================================');
      console.error('LLM ERROR');
      console.error('=====================================');
      console.error(err);

      throw new BadRequestException(
        'PDF was read successfully but AI extraction failed.',
      );
    }
  }
}
import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

/** Traduit les violations de contraintes MySQL en réponses 4xx compréhensibles. */
@Catch(QueryFailedError)
export class DatabaseErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseErrorFilter.name);

  catch(error: QueryFailedError, host: ArgumentsHost) {
    const code = (error.driverError as { code?: string }).code;
    const known: Record<string, [number, string]> = {
      ER_DUP_ENTRY: [HttpStatus.CONFLICT, 'Un élément identique existe déjà'],
      ER_ROW_IS_REFERENCED_2: [HttpStatus.CONFLICT, 'Suppression impossible : cet élément est utilisé ailleurs'],
      ER_NO_REFERENCED_ROW_2: [HttpStatus.BAD_REQUEST, 'Un élément lié est introuvable'],
      ER_BAD_NULL_ERROR: [HttpStatus.BAD_REQUEST, 'Un champ obligatoire est vide'],
    };
    const [status, message] = (code && known[code]) || [HttpStatus.INTERNAL_SERVER_ERROR, 'Erreur interne'];
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) this.logger.error(error.message, error.stack);
    host.switchToHttp().getResponse<Response>().status(status).json({ statusCode: status, message });
  }
}

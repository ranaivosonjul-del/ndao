import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

/** Traduit les violations de contraintes PostgreSQL en réponses 4xx compréhensibles. */
@Catch(QueryFailedError)
export class DatabaseErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseErrorFilter.name);

  catch(error: QueryFailedError, host: ArgumentsHost) {
    const { code, detail } = error.driverError as { code?: string; detail?: string };
    const [status, message] = this.translate(code, detail);
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) this.logger.error(error.message, error.stack);
    host.switchToHttp().getResponse<Response>().status(status).json({ statusCode: status, message });
  }

  private translate(code?: string, detail = ''): [number, string] {
    switch (code) {
      case '23505': // unique_violation
        return [HttpStatus.CONFLICT, 'Un élément identique existe déjà'];
      case '23503': // foreign_key_violation : suppression d'un élément utilisé, ou lien vers un élément absent
        return /still referenced/i.test(detail)
          ? [HttpStatus.CONFLICT, 'Suppression impossible : cet élément est utilisé ailleurs']
          : [HttpStatus.BAD_REQUEST, 'Un élément lié est introuvable'];
      case '23502': // not_null_violation
        return [HttpStatus.BAD_REQUEST, 'Un champ obligatoire est vide'];
      default:
        return [HttpStatus.INTERNAL_SERVER_ERROR, 'Erreur interne'];
    }
  }
}

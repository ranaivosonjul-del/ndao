import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiteSettings } from '../database/entities';

/** Réglages du site : une seule ligne (id = 1), créée à la première lecture si elle manque. */
@Injectable()
export class SettingsService {
  constructor(@InjectRepository(SiteSettings) private readonly repo: Repository<SiteSettings>) {}

  async get() {
    return (await this.repo.findOneBy({ id: 1 })) ?? (await this.repo.save(this.repo.create({ id: 1 })));
  }

  async update(patch: Partial<Omit<SiteSettings, 'id' | 'updatedAt'>>) {
    const settings = await this.get();
    Object.assign(settings, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
    return this.repo.save(settings);
  }
}

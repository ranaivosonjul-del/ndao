import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoadCondition } from '../common/enums';
import { env } from '../config/env';
import { City, CircuitStage, RoadSegment } from '../database/entities';
import { shortestPath } from './routing';

export interface Leg {
  from: { id: number; name: string; lat: number; lng: number };
  to: { id: number; name: string; lat: number; lng: number };
  distanceKm: number;
  durationHours: number;
  roadCondition: RoadCondition;
  roadName: string;
  geometry: [number, number][];
}

const point = (c: City) => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng });

export function summarize(legs: Leg[]) {
  const sum = (key: 'distanceKm' | 'durationHours') => Math.round(legs.reduce((s, l) => s + l[key], 0) * 10) / 10;
  return {
    legs,
    distanceKm: sum('distanceKm'),
    durationHours: sum('durationHours'),
    recommends4x4: legs.some((l) => l.roadCondition === RoadCondition.TRACK || l.roadCondition === RoadCondition.POOR),
  };
}

@Injectable()
export class RouteService {
  private readonly logger = new Logger(RouteService.name);

  constructor(
    @InjectRepository(RoadSegment) private readonly segments: Repository<RoadSegment>,
  ) {}

  private activeSegments() {
    return this.segments.find({ where: { isActive: true }, relations: { fromCity: true, toCity: true } });
  }

  private between(network: RoadSegment[], from: number, to: number): Leg[] | null {
    const path = shortestPath(network, from, to);
    return (
      path?.map(({ edge, reversed }) => {
        const [a, b] = reversed ? [edge.toCity, edge.fromCity] : [edge.fromCity, edge.toCity];
        const straight: [number, number][] = [
          [a.lat, a.lng],
          [b.lat, b.lng],
        ];
        const geometry = edge.geometry ? (reversed ? [...edge.geometry].reverse() : edge.geometry) : straight;
        return {
          from: point(a),
          to: point(b),
          distanceKm: edge.distanceKm,
          durationHours: edge.durationHours,
          roadCondition: edge.roadCondition,
          roadName: edge.roadName,
          geometry,
        };
      }) ?? null
    );
  }

  async route(fromCityId: number, toCityId: number) {
    const legs = this.between(await this.activeSegments(), fromCityId, toCityId);
    return legs ? summarize(legs) : null;
  }

  /** Étapes d'un circuit : les valeurs saisies priment, le réseau fournit le tracé. */
  async stageLegs(stages: CircuitStage[]) {
    const network = await this.activeSegments();
    return summarize(
      stages.map((stage) => {
        const path = this.between(network, stage.fromCityId, stage.toCityId);
        const straight: [number, number][] = [
          [stage.fromCity.lat, stage.fromCity.lng],
          [stage.toCity.lat, stage.toCity.lng],
        ];
        return {
          from: point(stage.fromCity),
          to: point(stage.toCity),
          distanceKm: stage.distanceKm,
          durationHours: stage.durationHours,
          roadCondition: stage.roadCondition,
          roadName: path?.[0]?.roadName ?? '',
          geometry: path?.length ? path.flatMap((l) => l.geometry) : straight,
        };
      }),
    );
  }

  /** Tracé routier via OSRM (facultatif) : en cas d'échec, la carte trace une ligne droite. */
  async fetchGeometry(from: City, to: City): Promise<[number, number][] | null> {
    if (!env.osrmUrl) return null;
    try {
      const url = `${env.osrmUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`;
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'ndao-voyage/0.1' },
      });
      const data = (await response.json()) as { routes?: { geometry: { coordinates: [number, number][] } }[] };
      return data.routes?.[0]?.geometry.coordinates.map(([lng, lat]) => [lat, lng]) ?? null;
    } catch (error) {
      this.logger.warn(`Tracé OSRM indisponible : ${(error as Error).message}`);
      return null;
    }
  }
}

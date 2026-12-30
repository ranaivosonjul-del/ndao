import type { Component } from 'vue';
import {
  Bus, Car, CarFront, Coffee, Droplets, Hotel, House, ShieldCheck, Snowflake,
  SquareParking, Sun, Tent, UserRound, UtensilsCrossed, Waves, Wifi,
} from '@lucide/vue';

export const vehicleIcons: Record<string, Component> = { '4X4': CarFront, MINIBUS: Bus, BERLINE: Car };

export const stayIcons: Record<string, Component> = { HOTEL: Hotel, LODGE: Tent, BUNGALOW: House };

export const amenityIcons: Record<string, Component> = {
  wifi: Wifi,
  breakfast: Coffee,
  restaurant: UtensilsCrossed,
  pool: Waves,
  parking: SquareParking,
  hot_water: Droplets,
  air_conditioning: Snowflake,
  solar_power: Sun,
  mosquito_net: ShieldCheck,
  guide_on_site: UserRound,
};

export const isRough = (condition: string) => condition === 'PISTE' || condition === 'DEGRADE';

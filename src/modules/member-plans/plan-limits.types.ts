export type PlanResourceKey = 'facilities' | 'devices' | 'clients' | 'rooms';

export type PlanFeatureLike = {
  label?: string;
  value?: string;
  included?: boolean;
};

export type PlanResourceLimits = Record<PlanResourceKey, number | null>;

export type PlanResourceUsage = Record<PlanResourceKey, number>;

export interface CompanyPlanLimitsResponse {
  planId: string | null;
  planName: string | null;
  limits: PlanResourceLimits;
  usage: PlanResourceUsage;
  remaining: Record<PlanResourceKey, number | null>;
}

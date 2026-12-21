import type { BranchStatus } from "@/types/domain";

export interface BranchRecord {
  id: string;
  restaurantId: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  geofenceRadiusM: number;
  timezone: string;
  status: BranchStatus;
  createdAt: string;
  updatedAt: string;
}

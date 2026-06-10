import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { EmployeeFacility } from "../../modules/employees/entities/employee-facility.entity";

/**
 * Resolves which facility a staff user is allowed to view.
 *
 * Staff switch facilities via the header dropdown, which only updates the frontend
 * user object (the JWT is not reissued). So list/report endpoints receive the chosen
 * facility as a `shelterId` query param. We honor that param only when the facility is
 * mapped to the staff member in `employee_facilities`; otherwise we fall back to their
 * primary/token facility. This keeps staff from querying facilities they aren't assigned to.
 */
@Injectable()
export class StaffFacilityScopeService {
  constructor(
    @InjectRepository(EmployeeFacility)
    private readonly employeeFacilityRepo: Repository<EmployeeFacility>,
  ) {}

  async resolveShelterId(
    userId?: string,
    tokenShelterId?: string,
    requestedShelterId?: string,
  ): Promise<string | undefined> {
    if (!userId) return tokenShelterId;
    const requested = requestedShelterId?.trim();
    if (requested) {
      const allowed = await this.employeeFacilityRepo.count({
        where: { employeId: userId, facilityId: requested },
      });
      if (allowed > 0) return requested;
    }
    return tokenShelterId;
  }
}

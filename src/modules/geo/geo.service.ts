import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Country } from "./entities/country.entity";
import { State } from "./entities/state.entity";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class GeoService {
  constructor(
    @InjectRepository(Country)
    private readonly countryRepo: Repository<Country>,
    @InjectRepository(State) private readonly stateRepo: Repository<State>,
  ) {}

  /** All active countries, ordered alphabetically */
  async getCountries(): Promise<Country[]> {
    return this.countryRepo.find({
      where: { isActive: true },
      order: { name: "ASC" },
    });
  }

  /** States for a given country — lookup by UUID id OR by ISO code */
  async getStatesByCountry(identifier: string): Promise<State[]> {
    const isUuid = UUID_RE.test(identifier);

    const country = isUuid
      ? await this.countryRepo.findOne({ where: { id: identifier } })
      : await this.countryRepo.findOne({
          where: { code: identifier.toUpperCase() },
        });

    if (!country) return [];

    return this.stateRepo.find({
      where: { countryId: country.id, isActive: true },
      order: { name: "ASC" },
    });
  }

  /** All active states with country info */
  async getAllStates(): Promise<State[]> {
    return this.stateRepo.find({
      where: { isActive: true },
      order: { name: "ASC" },
      relations: ["country"],
    });
  }
}

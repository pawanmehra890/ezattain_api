import { Controller, Get, Param } from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from "@nestjs/swagger";
import { GeoService } from "./geo.service";
import { Public } from "../../common/decorators/public.decorator";

@ApiTags("Geo")
@ApiBearerAuth()
@Controller("geo")
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Get("countries")
  @Public()
  @ApiOperation({ summary: "Get all active countries" })
  @ApiResponse({ status: 200, description: "List of countries" })
  async getCountries() {
    return this.geoService.getCountries();
  }

  @Get("countries/:identifier/states")
  @Public()
  @ApiOperation({ summary: "Get states for a country (by UUID or ISO code)" })
  @ApiParam({
    name: "identifier",
    description: "Country UUID or ISO code (e.g. US)",
  })
  @ApiResponse({ status: 200, description: "List of states for the country" })
  async getStatesByCountry(@Param("identifier") identifier: string) {
    return this.geoService.getStatesByCountry(identifier);
  }

  @Get("states")
  @Public()
  @ApiOperation({ summary: "Get all active states" })
  @ApiResponse({
    status: 200,
    description: "List of all states with country info",
  })
  async getAllStates() {
    return this.geoService.getAllStates();
  }
}

import { PartialType } from '@nestjs/swagger';
import { CreateMemberPlanDto } from './create-member-plan.dto';
import { IsBoolean, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateMemberPlanDto extends PartialType(CreateMemberPlanDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

import { IsArray, IsNumber, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class RemoveClientDto {
  @IsArray()
  @IsNumber({}, { each: true })
  @IsNotEmpty()
  enrollId: number[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  clientIds?: string[]; // Optional: client IDs to delete from local database
}

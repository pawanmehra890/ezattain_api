import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, Length } from "class-validator";
import { CompanyRegisterDto } from "./company-register.dto";

export class CompanyRegisterVerifyDto extends CompanyRegisterDto {
  @ApiProperty({ example: "123456" })
  @IsString()
  @IsNotEmpty()
  @Length(6, 6)
  otp: string;
}

import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, Matches } from "class-validator";
import {
  ACTIVATION_PASSWORD_REGEX,
  ACTIVATION_PASSWORD_VALIDATION_MESSAGE,
} from "../../../common/utils/password-policy";

export class CompanyActivateDto {
  @ApiProperty({ example: "SecurePass1!" })
  @IsString()
  @IsNotEmpty()
  @Matches(ACTIVATION_PASSWORD_REGEX, {
    message: ACTIVATION_PASSWORD_VALIDATION_MESSAGE,
  })
  password: string;
}

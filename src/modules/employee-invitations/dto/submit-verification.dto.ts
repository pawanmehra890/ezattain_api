import {
  IsNotEmpty,
  IsString,
  IsOptional,
  MinLength,
  Length,
} from "class-validator";

export class SubmitVerificationDto {
  @IsNotEmpty()
  @IsString()
  token: string;

  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  firstName: string;

  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  lastName: string;

  @IsNotEmpty()
  @IsString()
  @Length(1, 30)
  mobile: string;

  @IsOptional()
  @IsString()
  @Length(1, 10)
  countryCode?: string;

  @IsNotEmpty()
  @IsString()
  address: string;

  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  country: string;

  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  state: string;

  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  city: string;

  @IsNotEmpty()
  @IsString()
  @Length(1, 20)
  zipcode: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(6, { message: "Password must be at least 6 characters long" })
  password: string;
}

import { IsString, IsNotEmpty, IsEmail, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class UpdateShelterCredentialsDto {
  @ApiProperty({
    example: "shelter@example.com",
    description: "New login email for the shelter",
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: "NewPass@123",
    description: "New password (min 6 characters)",
    minLength: 6,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6, { message: "Password must be at least 6 characters long" })
  password: string;
}

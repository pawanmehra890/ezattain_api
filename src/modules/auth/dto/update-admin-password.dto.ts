import { IsString, MinLength, IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class UpdateAdminPasswordDto {
  @ApiProperty({
    example: "password",
    description: "Current password for verification",
  })
  @IsNotEmpty({ message: "Current password is required" })
  @IsString({ message: "Current password must be a string" })
  currentPassword: string;

  @ApiProperty({
    example: "NewPass@123",
    description: "New password (min 6 characters)",
    minLength: 6,
  })
  @IsNotEmpty({ message: "Password is required" })
  @IsString({ message: "Password must be a string" })
  @MinLength(6, { message: "Password must be at least 6 characters long" })
  password: string;
}

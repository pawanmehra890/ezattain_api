import { IsString, IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class UsersUploadExcelDto {
  @ApiProperty({
    example: "base64encodedstring==",
    description:
      "Base64-encoded Excel (.xlsx) file. Expected columns: enrollId, staffNumber, name, departmentId, punchPwd, phone, email, gender, caresId",
  })
  @IsString()
  @IsNotEmpty()
  file: string;
}

import { ApiProperty } from "@nestjs/swagger";
import { IsString, Length, Matches } from "class-validator";

export class LoginDto {
  @ApiProperty({ example: "admin", minLength: 1, maxLength: 100 })
  @IsString()
  @Length(1, 100)
  @Matches(/\S/)
  username!: string;

  @ApiProperty({ format: "password", minLength: 1, maxLength: 256 })
  @IsString()
  @Length(1, 256)
  password!: string;
}

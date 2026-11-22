import { ApiProperty } from "@nestjs/swagger";

export class AuthUserDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: "admin" }) username!: string;
}

export class LoginResponseDto {
  @ApiProperty({
    description:
      "Opaque session token. Use it with the Bearer authorization scheme.",
  })
  accessToken!: string;
  @ApiProperty({ example: "Bearer" }) tokenType!: string;
  @ApiProperty({ format: "date-time" }) expiresAt!: string;
  @ApiProperty({ type: AuthUserDto }) user!: AuthUserDto;
}

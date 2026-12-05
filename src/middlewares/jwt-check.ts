// src/middlewares/jwt-check.ts

import jwt, { JwtPayload } from "jsonwebtoken";

export const jwtCheck = async (ctx, next) => {
  const authorization = ctx.request.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    return ctx.unauthorized("Token không tồn tại");
  }

  const jwtSecret =
    process.env.JWT_SECRET ||
    global.strapi.config.get("plugin.users-permissions.jwtSecret");
  if (!jwtSecret) {
    return ctx.internalServerError("Thiếu JWT_SECRET");
  }

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(
      authorization.slice("Bearer ".length),
      jwtSecret,
    ) as JwtPayload;
  } catch (error) {
    return ctx.unauthorized("Token không hợp lệ");
  }

  if (typeof decoded.phoneNumber !== "string") {
    return ctx.unauthorized("Token không hợp lệ");
  }

  const user = await global.strapi.db
    .query("plugin::users-permissions.user")
    .findOne({ where: { phoneNumber: decoded.phoneNumber } });
  if (!user || user.blocked) {
    return ctx.unauthorized("Tài khoản không hợp lệ");
  }
  if ((user.tokenVersion ?? 0) !== decoded.tokenVersion) {
    return ctx.unauthorized("Token người dùng đã bị thu hồi");
  }

  ctx.state.user = {
    id: user.id,
    phoneNumber: user.phoneNumber,
    roleName: user.roleName,
  };
  await next();
};

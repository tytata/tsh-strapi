import { Context } from "koa";
import bcrypt from "bcryptjs";
import jwt, { JwtPayload } from "jsonwebtoken";
import { timingSafeEqual } from "crypto";
export default {
  async register(ctx) {
    try {
      const {
        fullName,
        phoneNumber,
        password,
        address,
        provinceCity,
        country,
        email,
        dob,
      } = ctx.request.body;

      if (
        typeof phoneNumber !== "string" ||
        typeof password !== "string" ||
        !phoneNumber ||
        !password
      ) {
        return ctx.badRequest("Số điện thoại và mật khẩu là bắt buộc");
      }

      const existingUser = await strapi.db
        .query("plugin::users-permissions.user")
        .findOne({
          where: { phoneNumber },
        });

      if (existingUser) {
        return ctx.badRequest("Số điện thoại đã được sử dụng");
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const hashedPhoneNumber = await bcrypt.hash(phoneNumber, 10);
      const newUser = await strapi
        .plugin("users-permissions")
        .service("user")
        .add({
          fullName,
          phoneNumber,
          password: hashedPassword,
          password_restore: hashedPhoneNumber,
          address,
          provinceCity,
          country,
          email: email || "", // Nếu không có email thì để trống
          dob,
          username: phoneNumber,
          confirmed: true,
          provider: "local",
          roleName: "user",
        });

      return ctx.created({
        message: "Đăng ký thành công",
        user: {
          id: newUser.id,
          fullName: newUser.fullName,
          phoneNumber: newUser.phoneNumber,
          email: newUser.email,
          roleName: newUser.roleName,
        },
      });
    } catch (error) {
      strapi.log.error("Đăng ký người dùng thất bại.");
      return ctx.internalServerError("Không thể đăng ký người dùng.");
    }
  },

  async login(ctx) {
    try {
      const { phoneNumber, password } = ctx.request.body;

      if (
        typeof phoneNumber !== "string" ||
        typeof password !== "string" ||
        !phoneNumber ||
        !password
      ) {
        return ctx.badRequest("Số điện thoại và mật khẩu là bắt buộc");
      }

      const user = await strapi.db
        .query("plugin::users-permissions.user")
        .findOne({
          where: { phoneNumber },
        });

      if (!user || user.blocked) {
        return ctx.unauthorized("Số điện thoại hoặc mật khẩu không đúng");
      }

      const passwordMatch = await bcrypt.compare(password, user.password);
      if (!passwordMatch) {
        return ctx.unauthorized("Số điện thoại hoặc mật khẩu không đúng");
      }

      const jwtSecret =
        process.env.JWT_SECRET ||
        strapi.config.get("plugin.users-permissions.jwtSecret");
      if (!jwtSecret) {
        return ctx.internalServerError("Thiếu JWT_SECRET");
      }

      const token = jwt.sign(
        {
          id: user.id,
          phoneNumber: user.phoneNumber,
          tokenVersion: user.tokenVersion ?? 0,
        },
        jwtSecret,
        {
          expiresIn: "7d",
        },
      );

      return ctx.send({
        message: "Đăng nhập thành công",
        jwt: token,
        user: {
          id: user.id,
          fullName: user.fullName,
          phoneNumber: user.phoneNumber,
          email: user.email,
          roleName: user.roleName,
        },
      });
    } catch (error) {
      strapi.log.error("Đăng nhập thất bại.");
      return ctx.internalServerError("Không thể đăng nhập.");
    }
  },

  async verifyConverterAccess(ctx: Context) {
    const expectedServiceToken = process.env.CONVERTER_SERVICE_TOKEN;
    const providedServiceToken = ctx.get("x-converter-service-token");
    if (!expectedServiceToken) {
      ctx.throw(503, "Xác minh dịch vụ chưa được cấu hình.");
    }

    const expected = Buffer.from(expectedServiceToken);
    const provided = Buffer.from(providedServiceToken);
    if (
      expected.length !== provided.length ||
      !timingSafeEqual(expected, provided)
    ) {
      return ctx.unauthorized("Dịch vụ không được phép.");
    }

    const authorization = ctx.get("authorization");
    if (!authorization.startsWith("Bearer ")) {
      return ctx.unauthorized("Thiếu token người dùng.");
    }

    const jwtSecret =
      process.env.JWT_SECRET ||
      strapi.config.get("plugin.users-permissions.jwtSecret");
    if (!jwtSecret) {
      return ctx.internalServerError("Thiếu JWT_SECRET.");
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(
        authorization.slice("Bearer ".length),
        jwtSecret,
      ) as JwtPayload;
    } catch {
      return ctx.unauthorized("Token người dùng không hợp lệ.");
    }

    if (typeof decoded.phoneNumber !== "string") {
      return ctx.unauthorized("Token người dùng không hợp lệ.");
    }

    const user = await strapi.db
      .query("plugin::users-permissions.user")
      .findOne({ where: { phoneNumber: decoded.phoneNumber } });
    if (!user || user.blocked) {
      return ctx.unauthorized("Tài khoản không hợp lệ.");
    }
    if ((user.tokenVersion ?? 0) !== decoded.tokenVersion) {
      return ctx.unauthorized("Token người dùng đã bị thu hồi.");
    }
    if (user.roleName !== "admin") {
      return ctx.forbidden("Chỉ quản trị viên mới được sử dụng converter.");
    }

    return ctx.send({
      authorized: true,
      user: {
        id: user.id,
        roleName: user.roleName,
      },
    });
  },

  async logout(ctx: Context) {
    const authorization = ctx.get("authorization");
    if (!authorization.startsWith("Bearer ")) {
      return ctx.unauthorized("Thiếu token.");
    }

    const jwtSecret =
      process.env.JWT_SECRET ||
      strapi.config.get("plugin.users-permissions.jwtSecret");
    if (!jwtSecret) {
      return ctx.internalServerError("Thiếu JWT_SECRET.");
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(
        authorization.slice("Bearer ".length),
        jwtSecret,
      ) as JwtPayload;
    } catch {
      return ctx.unauthorized("Token không hợp lệ.");
    }

    if (typeof decoded.phoneNumber !== "string") {
      return ctx.unauthorized("Token không hợp lệ.");
    }

    const user = await strapi.db
      .query("plugin::users-permissions.user")
      .findOne({ where: { phoneNumber: decoded.phoneNumber } });
    if (!user || user.blocked) {
      return ctx.unauthorized("Tài khoản không hợp lệ.");
    }
    if ((user.tokenVersion ?? 0) !== decoded.tokenVersion) {
      return ctx.unauthorized("Token người dùng đã bị thu hồi.");
    }

    await strapi.db.query("plugin::users-permissions.user").update({
      where: { id: user.id },
      data: { tokenVersion: (user.tokenVersion ?? 0) + 1 },
    });
    return ctx.send({ message: "Đăng xuất thành công" });
  },
  async protected(ctx: Context) {
    return ctx.send({
      message: "Dữ liệu bảo vệ đã được truy cập!",
      user: ctx.state.user,
    });
  },

async updateProfile(ctx: Context) {
  try {
    const authHeader = ctx.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return ctx.unauthorized("Thiếu token");
    }

    const token = authHeader.split(" ")[1];
    const jwtSecret =
      process.env.JWT_SECRET ||
      strapi.config.get("plugin.users-permissions.jwtSecret");
    if (!jwtSecret) {
      return ctx.internalServerError("Thiếu JWT_SECRET");
    }

    const decoded = jwt.verify(token, jwtSecret) as JwtPayload;
    const phoneNumber = decoded?.phoneNumber;

    if (!phoneNumber) {
      return ctx.unauthorized("Token không hợp lệ");
    }

    const {
      fullName,
      email,
      address,
      provinceCity,
      country,
      password,
      newPassword,
      newDob, // 👈 lấy thêm ngày sinh mới
    } = ctx.request.body;

    const user = await strapi.db
      .query("plugin::users-permissions.user")
      .findOne({
        where: { phoneNumber },
      });

    if (!user) {
      return ctx.notFound("User không tồn tại");
    }
    if ((user.tokenVersion ?? 0) !== decoded.tokenVersion) {
      return ctx.unauthorized("Token người dùng đã bị thu hồi.");
    }

    if (newPassword) {
      if (!password) {
        return ctx.badRequest("Cần nhập mật khẩu hiện tại để thay đổi mật khẩu");
      }
      const passwordMatch = await bcrypt.compare(password, user.password);
      if (!passwordMatch) {
        return ctx.unauthorized("Mật khẩu hiện tại không đúng");
      }
    }

    const updatedPassword = newPassword
      ? await bcrypt.hash(newPassword, 10)
      : user.password;

    const updatedUser = await strapi.db
      .query("plugin::users-permissions.user")
      .update({
        where: { phoneNumber },
        data: {
          fullName: fullName || user.fullName,
          email: email || user.email,
          address: address || user.address,
          provinceCity: provinceCity || user.provinceCity,
          country: country || user.country,
          password: updatedPassword,
          dob: newDob || user.dob, // 👈 cập nhật ngày sinh nếu có
        },
      });

    return ctx.send({
      message: "Cập nhật thông tin thành công",
      user: {
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        address: updatedUser.address,
        provinceCity: updatedUser.provinceCity,
        country: updatedUser.country,
        phoneNumber: updatedUser.phoneNumber,
        dob: updatedUser.dob,
      },
    });
  } catch (error) {
    console.error("Lỗi cập nhật thông tin:", error);
    return ctx.internalServerError(
      `Lỗi cập nhật thông tin: ${error.message}`,
    );
  }
},


  // Lấy thông tin người dùng với role
  async getUserInfo(ctx) {
    try {
      const authHeader = ctx.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return ctx.unauthorized("Thiếu token");
      }

      const token = authHeader.split(" ")[1];
      const jwtSecret =
        process.env.JWT_SECRET ||
        strapi.config.get("plugin.users-permissions.jwtSecret");
      if (!jwtSecret) {
        return ctx.internalServerError("Thiếu JWT_SECRET");
      }

      // Giải mã JWT để lấy số điện thoại của user
      const decoded = jwt.verify(token, jwtSecret) as JwtPayload;
      const phoneNumber = decoded?.phoneNumber;

      if (!phoneNumber) {
        return ctx.unauthorized("Token không hợp lệ");
      }

      // Lấy thông tin người dùng từ database
      const user = await strapi.db
        .query("plugin::users-permissions.user")
        .findOne({
          where: { phoneNumber },
          populate: { role: true },
        });

      if (!user) {
        return ctx.notFound("User không tồn tại");
      }
      if ((user.tokenVersion ?? 0) !== decoded.tokenVersion) {
        return ctx.unauthorized("Token người dùng đã bị thu hồi.");
      }

      // Trả về thông tin người dùng cùng với role
      return ctx.send({
        id: user.id,
        fullName: user.fullName,
        phoneNumber: user.phoneNumber,
        email: user.email,
        roleName: user.roleName, // Lấy tên role
      });
    } catch (error) {
      return ctx.internalServerError("Lỗi lấy thông tin người dùng: " + error);
    }
  },
};

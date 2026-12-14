import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles-auth.decorator';
import { STAFF_ROLES, isStaff } from '../auth/access';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService, userStatus } from './users.service';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
  Query,
  Request,
} from '@nestjs/common';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Roles(...STAFF_ROLES)
  @Post()
  createUser(@Request() req, @Body() createUserDto: CreateUserDto) {
    return this.usersService.createUser(req.user, createUserDto);
  }

  // Сотрудник меняет любого пользователя. Эмитент (старый клиент шлёт сюда
  // сохранение профиля) — только себя и только ФИО и ПИН.
  @Put()
  updateUser(@Request() req, @Body() updateUserDto: UpdateUserDto) {
    if (!isStaff(req.user)) {
      if (updateUserDto?.id != null && Number(updateUserDto.id) !== req.user.userId) {
        throw new ForbiddenException('Нет доступа');
      }
      return this.usersService.updateProfile(req.user.userId, updateUserDto);
    }
    return this.usersService.updateUser(req.user, updateUserDto);
  }

  // Свой профиль: любой вошедший пользователь меняет только своё ФИО и ПИН
  @Put('profile')
  updateProfile(@Request() req, @Body() body) {
    return this.usersService.updateProfile(req.user.userId, body);
  }

  @Roles(...STAFF_ROLES)
  @Get()
  findAll(@Query() query) {
    return this.usersService.findAll(query);
  }

  @Roles(...STAFF_ROLES)
  @Get('stats')
  stats() {
    return this.usersService.stats();
  }

  // Свободен ли логин (проверка в форме прямо при вводе)
  @Roles(...STAFF_ROLES)
  @Get('check-login')
  checkLogin(@Query('login') login: string, @Query('exceptId') exceptId?: string) {
    return this.usersService.isLoginAvailable(login, Number(exceptId));
  }

  // Шаблон формы (профиль пользователя открывают все роли)
  @Get('temp/:form_type')
  getTemplate(@Param('form_type') form_type: string) {
    return this.usersService.getTemplate(form_type);
  }

  @Get(':id')
  async findOne(@Request() req, @Param('id', ParseIntPipe) id: number) {
    // Эмитент может смотреть только свою учётную запись
    if (!isStaff(req.user) && req.user.userId !== id) {
      throw new ForbiddenException('Нет доступа');
    }
    const user = await this.usersService.findUserByPk(id);
    if (!user) return user;
    // Хэш пароля и служебные поля наружу не отдаём
    const { password, failedLoginAttempts, ...rest } = user.toJSON() as any;
    // Сотрудникам показываем состояние безопасности учётной записи
    if (isStaff(req.user)) {
      return { ...rest, failedLoginAttempts, status: userStatus(user) };
    }
    return rest;
  }

  @Roles(...STAFF_ROLES)
  @Post('/delete')
  deleteUser(@Request() req, @Body() removeUserDto: { id: number }) {
    return this.usersService.deleteUser(req.user, removeUserDto);
  }

  @Roles(...STAFF_ROLES)
  @Post(':id/unlock')
  unlockUser(@Request() req, @Param('id', ParseIntPipe) id: number) {
    return this.usersService.unlockUser(req.user, id);
  }

  // Сброс пароля: генерируется одноразовый пароль, который пользователь обязан сменить при входе.
  // Пароль показывается администратору один раз и нигде не хранится в открытом виде.
  @Roles(...STAFF_ROLES)
  @Post(':id/reset-password')
  @Header('Cache-Control', 'no-store')
  resetUserPass(@Request() req, @Param('id', ParseIntPipe) id: number) {
    return this.usersService.resetUserPass(req.user, id);
  }
}

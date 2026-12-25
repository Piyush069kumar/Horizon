import { prisma } from './prisma';
import { CreateUserInput, UpdateUserInput } from '../validators/user.validator';
import { Role } from '@prisma/client';

export class UserRepository {
  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        lastSeenAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async findByEmailWithPassword(email: string) {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  async findAll(role?: Role) {
    return prisma.user.findMany({
      where: role ? { role } : undefined,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        lastSeenAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async create(data: Omit<CreateUserInput, 'password'> & { passwordHash: string }) {
    const { password, ...dbData } = data as any;
    return prisma.user.create({
      data: dbData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async update(id: string, data: Partial<Omit<UpdateUserInput, 'password'>> & { passwordHash?: string; lastSeenAt?: Date }) {
    const { password, ...dbData } = data as any;
    return prisma.user.update({
      where: { id },
      data: dbData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        lastSeenAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async delete(id: string) {
    return prisma.user.delete({
      where: { id },
    });
  }
}

export const userRepository = new UserRepository();

import { prisma } from './prisma';
import { CreateClientInput, UpdateClientInput } from '../validators/client.validator';

export class ClientRepository {
  async findById(id: string) {
    return prisma.client.findUnique({
      where: { id },
      include: {
        projects: {
          select: {
            id: true,
            name: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async findAll() {
    return prisma.client.findMany({
      include: {
        _count: {
          select: { projects: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(data: CreateClientInput) {
    return prisma.client.create({
      data: {
        name: data.name,
        email: data.email,
        company: data.company,
      },
    });
  }

  async update(id: string, data: UpdateClientInput) {
    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.company !== undefined) updateData.company = data.company;

    return prisma.client.update({
      where: { id },
      data: updateData,
    });
  }

  async delete(id: string) {
    return prisma.client.delete({
      where: { id },
    });
  }
}

export const clientRepository = new ClientRepository();

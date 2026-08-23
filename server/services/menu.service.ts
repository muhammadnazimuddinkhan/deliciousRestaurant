import type { PrismaClient } from "@prisma/client";
import { expectedError } from "../lib/errors";

export interface CategoryInput {
  name: string;
  description?: string;
  sortOrder?: number;
}
export interface MenuItemInput {
  categoryId: number;
  name: string;
  description?: string;
  priceCents: number;
  isAvailable?: boolean;
  sortOrder?: number;
}

const assertNonEmpty = (value: string | undefined, field: string): string => {
  const v = (value ?? "").trim();
  if (!v) throw expectedError(`${field} is required.`);
  return v;
};

export async function createCategory(prisma: PrismaClient, input: CategoryInput) {
  const name = assertNonEmpty(input.name, "Category name");
  try {
    return await prisma.category.create({
      data: { name, description: input.description, sortOrder: input.sortOrder ?? 0 },
    });
  } catch {
    throw expectedError(`Category "${name}" already exists.`);
  }
}

export async function updateCategory(
  prisma: PrismaClient,
  id: number,
  input: Partial<CategoryInput> & { isActive?: boolean },
) {
  await prisma.category.findUniqueOrThrow({ where: { id } }).catch(() => {
    throw expectedError("Category not found.");
  });
  return prisma.category.update({ where: { id }, data: input });
}

export async function listCategories(prisma: PrismaClient) {
  return prisma.category.findMany({
    include: {
      items: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export async function createMenuItem(prisma: PrismaClient, input: MenuItemInput) {
  const name = assertNonEmpty(input.name, "Item name");
  if (!Number.isInteger(input.priceCents) || input.priceCents <= 0) {
    throw expectedError("Price must be a positive amount.");
  }
  const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
  if (!category || !category.isActive) throw expectedError("Selected category is unavailable.");
  try {
    return await prisma.menuItem.create({
      data: {
        categoryId: input.categoryId,
        name,
        description: input.description,
        priceCents: input.priceCents,
        isAvailable: input.isAvailable ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });
  } catch {
    throw expectedError(`Menu item "${name}" already exists.`);
  }
}

export async function updateMenuItem(
  prisma: PrismaClient,
  id: number,
  input: Partial<MenuItemInput> & { isActive?: boolean },
) {
  if (
    input.priceCents !== undefined &&
    (!Number.isInteger(input.priceCents) || input.priceCents <= 0)
  ) {
    throw expectedError("Price must be a positive amount.");
  }
  await prisma.menuItem
    .update({ where: { id }, data: { ...input, updatedAt: undefined } })
    .catch(() => {
      throw expectedError("Menu item not found.");
    });
  return prisma.menuItem.findUniqueOrThrow({ where: { id } });
}

export async function setAvailability(prisma: PrismaClient, id: number, isAvailable: boolean) {
  return prisma.menuItem.update({ where: { id }, data: { isAvailable } });
}

export async function deactivateMenuItem(prisma: PrismaClient, id: number) {
  const used = await prisma.orderItem.findFirst({ where: { menuItemId: id } });
  if (used) {
    return prisma.menuItem.update({ where: { id }, data: { isActive: false, isAvailable: false } });
  }
  await prisma.menuItemInventoryLink.deleteMany({ where: { menuItemId: id } });
  await prisma.menuItem.delete({ where: { id } }).catch(() => {
    throw expectedError("Menu item not found.");
  });
  return null;
}

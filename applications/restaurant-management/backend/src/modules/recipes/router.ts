import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../../middlewares/auth-session.js';
import { notFoundError } from '../../error-handler.js';

export const recipeIngredientSchema = z.object({
  ingredient_id: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().min(1),
  cost_price_at_time: z.number().nonnegative().optional(),
  notes: z.string().optional(),
});

export const createRecipeSchema = z.object({
  menu_item_id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  yield_quantity: z.number().positive().default(1),
  yield_unit: z.string().default('portion'),
  portion_size: z.number().positive().optional(),
  prep_time_minutes: z.number().int().nonnegative().optional(),
  cook_time_minutes: z.number().int().nonnegative().optional(),
  instructions: z.string().optional(),
  notes: z.string().optional(),
  ingredients: z.array(recipeIngredientSchema).min(1),
});

export const updateRecipeSchema = createRecipeSchema.partial();

export function recipesRouter(): Router {
  const router = Router();

  // List recipes
  router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      let query = db
        .selectFrom('recipes')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null);

      if (req.query.menu_item_id) {
        query = query.where('menu_item_id', '=', String(req.query.menu_item_id));
      }

      const recipes = await query.orderBy('name', 'asc').execute();
      res.json({ success: true, data: recipes });
    } catch (err) {
      next(err);
    }
  });

  // Get recipe with ingredients & cost breakdown
  router.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const recipe = await db
        .selectFrom('recipes')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!recipe) throw notFoundError('Recipe not found');

      const ingredients = await db
        .selectFrom('recipe_ingredients')
        .innerJoin('ingredients', 'ingredients.id', 'recipe_ingredients.ingredient_id')
        .select([
          'recipe_ingredients.id',
          'recipe_ingredients.recipe_id',
          'recipe_ingredients.ingredient_id',
          'recipe_ingredients.quantity',
          'recipe_ingredients.unit',
          'recipe_ingredients.cost_price_at_time',
          'ingredients.name as ingredient_name',
          'ingredients.cost_price as current_cost_price',
          'ingredients.unit as ingredient_unit',
        ])
        .where('recipe_ingredients.recipe_id', '=', recipe.id)
        .where('recipe_ingredients.deleted_at', 'is', null)
        .execute();

      res.json({ success: true, data: { ...recipe, ingredients } });
    } catch (err) {
      next(err);
    }
  });

  // Create recipe
  router.post('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const body = createRecipeSchema.parse(req.body);
      const recipeId = uuidv4();

      let calculatedCost = 0;

      await db.transaction().execute(async (trx) => {
        // Compute cost from current ingredient prices
        const ingredientRecords = [];
        for (const item of body.ingredients) {
          const ing = await trx
            .selectFrom('ingredients')
            .selectAll()
            .where('id', '=', item.ingredient_id)
            .executeTakeFirst();

          const unitCost = item.cost_price_at_time ?? (ing ? Number(ing.cost_price) : 0);
          const totalIngCost = Number(item.quantity) * unitCost;
          calculatedCost += totalIngCost;

          ingredientRecords.push({
            id: uuidv4(),
            recipe_id: recipeId,
            ingredient_id: item.ingredient_id,
            quantity: item.quantity,
            unit: item.unit,
            cost_price_at_time: unitCost,
            notes: item.notes ?? null,
            created_at: new Date(),
          });
        }

        const costPerPortion = calculatedCost / Number(body.yield_quantity || 1);

        await trx
          .insertInto('recipes')
          .values({
            id: recipeId,
            organization_id: req.organizationId!,
            menu_item_id: body.menu_item_id,
            name: body.name,
            description: body.description ?? null,
            version: 1,
            yield_quantity: body.yield_quantity,
            yield_unit: body.yield_unit,
            portion_size: body.portion_size ?? null,
            prep_time_minutes: body.prep_time_minutes ?? null,
            cook_time_minutes: body.cook_time_minutes ?? null,
            instructions: body.instructions ?? null,
            cost_per_portion: costPerPortion,
            status: 'active',
            created_by: req.userId ?? null,
            created_at: new Date(),
            updated_at: new Date(),
          })
          .execute();

        for (const ingRec of ingredientRecords) {
          await trx.insertInto('recipe_ingredients').values(ingRec).execute();
        }
      });

      const created = await db
        .selectFrom('recipes')
        .selectAll()
        .where('id', '=', recipeId)
        .executeTakeFirst();

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  });

  // Calculate recipe stock consumption preview for a menu item
  router.get('/menu-item/:menuItemId/consumption', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const quantity = Math.max(1, Number(req.query.quantity || 1));

      const recipe = await db
        .selectFrom('recipes')
        .selectAll()
        .where('menu_item_id', '=', req.params.menuItemId)
        .where('organization_id', '=', req.organizationId!)
        .where('status', '=', 'active')
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!recipe) {
        return res.json({ success: true, has_recipe: false, ingredients_consumed: [] });
      }

      const ingredients = await db
        .selectFrom('recipe_ingredients')
        .innerJoin('ingredients', 'ingredients.id', 'recipe_ingredients.ingredient_id')
        .select([
          'ingredients.id as ingredient_id',
          'ingredients.name as ingredient_name',
          'recipe_ingredients.quantity as base_quantity',
          'recipe_ingredients.unit',
        ])
        .where('recipe_ingredients.recipe_id', '=', recipe.id)
        .where('recipe_ingredients.deleted_at', 'is', null)
        .execute();

      const yieldQty = Number(recipe.yield_quantity || 1);
      const factor = quantity / yieldQty;

      const consumption = ingredients.map((ing) => ({
        ingredient_id: ing.ingredient_id,
        ingredient_name: ing.ingredient_name,
        total_quantity: Number(ing.base_quantity) * factor,
        unit: ing.unit,
      }));

      res.json({
        success: true,
        has_recipe: true,
        recipe_id: recipe.id,
        quantity_ordered: quantity,
        ingredients_consumed: consumption,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

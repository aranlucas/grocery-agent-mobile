import type { GroceryState } from "@/lib/grocery-contracts";
import { Pressable, View } from "react-native";
import { ArrowRight, BookMarked, Save, ShoppingBasket, ShoppingCart } from "lucide-react-native";
import { KrogerProductImage } from "@/components/kroger-product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { MarkdownText } from "@/components/ui/markdown-text";
import { Price } from "@/components/ui/price";
import { Text } from "@/components/ui/text";
import { cartSubtotal, keyGroceryRows, pantryNames } from "@/lib/grocery-state";
import { Disclosure } from "@/components/ui/disclosure";
import { useState } from "react";

export function GroceryStateCard({
  state,
  onOpenList,
  onAddToCart,
  onSaveList,
  onSaveRecipe,
  adding = false,
  connected,
}: {
  state: GroceryState;
  onOpenList?: () => void;
  onAddToCart?: () => void;
  onSaveList?: () => void;
  onSaveRecipe?: () => void;
  adding?: boolean;
  connected: boolean;
}) {
  const [mealOpen, setMealOpen] = useState(false);
  const list = state.shopping_list ?? [];
  const cart = state.cart ?? [];
  const matches = state.product_matches ?? [];
  if (!list.length && !state.meal_plan && !state.recipe && !cart.length) return null;

  return (
    <Card>
      <PlanHeader connected={connected} adding={adding} ready={state.status === "ready"} />
      <CardContent className="gap-3.5">
        {state.meal_plan ? (
          <Disclosure label="Meal plan" open={mealOpen} onOpenChange={setMealOpen}>
            <View className="min-w-0">
              <MarkdownText content={state.meal_plan} />
            </View>
          </Disclosure>
        ) : null}

        {state.recipe ? (
          <RecipePreview recipe={state.recipe} adding={adding} onSave={onSaveRecipe} />
        ) : null}

        <GroceryPreview state={state} />
        <PlanListSummary state={state} onOpenList={onOpenList} />
      </CardContent>

      {list.length > 0 ? (
        <PlanActions
          ready={state.status === "ready"}
          hasMatches={matches.length > 0}
          adding={adding}
          onSaveList={onSaveList}
          onAddToCart={connected ? onAddToCart : undefined}
        />
      ) : null}
    </Card>
  );
}

function GroceryPreview({ state }: { state: GroceryState }) {
  const { shopping_list: list = [], product_matches: matches = [], cart = [] } = state;
  const preview: { name: string; upc?: string; imageUrl?: string }[] = matches.length
    ? matches
        .slice(0, 3)
        .map((item) => ({ name: item.name, upc: item.upc, imageUrl: item.image_url }))
    : cart.length > 0
      ? cart.slice(0, 3).map((item) => ({ name: item.name, upc: item.upc }))
      : list.slice(0, 3).map((name) => ({ name }));
  return preview.length ? (
    <View className="gap-2">
      {keyGroceryRows(preview).map((item) => (
        <View className="flex-row items-center gap-3" key={item.key}>
          <KrogerProductImage imageUrl={item.imageUrl} name={item.name} size="compact" />
          <Text className="flex-1" numberOfLines={2}>
            {item.name}
          </Text>
        </View>
      ))}
    </View>
  ) : null;
}

function RecipePreview({
  recipe,
  adding,
  onSave,
}: {
  recipe: NonNullable<GroceryState["recipe"]>;
  adding: boolean;
  onSave?: () => void;
}) {
  return (
    <View className="gap-2 rounded-2xl bg-muted p-3">
      <View className="flex-row items-center gap-2">
        <Icon as={BookMarked} className="size-4.5 text-primary" />
        <Text className="flex-1" variant="large">
          {recipe.title}
        </Text>
      </View>
      {recipe.description ? (
        <Text numberOfLines={3} variant="muted">
          {recipe.description}
        </Text>
      ) : null}
      <Text variant="muted">
        {recipe.ingredients.length} ingredients · {recipe.steps.length} steps
      </Text>
      {onSave ? (
        <Button
          disabled={adding}
          icon={<Icon as={Save} className="size-4.5 text-secondary-foreground" />}
          onPress={onSave}
          size="sm"
          variant="secondary"
        >
          Save recipe
        </Button>
      ) : null}
    </View>
  );
}

function PlanListSummary({ state, onOpenList }: { state: GroceryState; onOpenList?: () => void }) {
  const { shopping_list: list = [], cart = [] } = state;
  const pantry = pantryNames(state.shopping_profile?.pantry ?? []);
  const skipped = list.filter((item) => pantry.has(item.trim().toLocaleLowerCase()));
  const subtotal = cartSubtotal(cart);
  if (!list.length && !cart.length) return null;
  return (
    <Pressable
      accessibilityRole={onOpenList ? "button" : undefined}
      className="min-h-14 flex-row items-center justify-between gap-3 rounded-2xl bg-primary-surface px-4 py-3 active:opacity-70"
      disabled={!onOpenList}
      onPress={onOpenList}
    >
      <View className="flex-1">
        <Text variant="large">Review {Math.max(list.length, cart.length)} items</Text>
        {subtotal > 0 ? (
          <Price
            amount={subtotal}
            prefix="Estimated subtotal"
            textClassName="text-sm text-muted-foreground"
          />
        ) : (
          <Text className="mt-0.5" variant="muted">
            Check quantities and matches
          </Text>
        )}
        {skipped.length ? <Text variant="muted">{skipped.length} in pantry</Text> : null}
      </View>
      <Icon as={ArrowRight} className="size-5 text-secondary" />
    </Pressable>
  );
}

function PlanActions({
  ready,
  hasMatches,
  adding,
  onSaveList,
  onAddToCart,
}: {
  ready: boolean;
  hasMatches: boolean;
  adding: boolean;
  onSaveList?: () => void;
  onAddToCart?: () => void;
}) {
  if (!onSaveList && !onAddToCart) return null;
  return (
    <CardFooter className="flex-col items-stretch gap-2 pt-0 sm:flex-row">
      {onSaveList ? (
        <Button
          className="w-full sm:w-auto sm:flex-1"
          disabled={adding || !ready}
          icon={<Icon as={Save} className="size-4.5 text-secondary-foreground" />}
          onPress={onSaveList}
          size="lg"
          variant="secondary"
        >
          Save list
        </Button>
      ) : null}
      {onAddToCart ? (
        <Button
          className="w-full sm:w-auto sm:flex-1"
          icon={<Icon as={ShoppingCart} className="size-4.5 text-primary-foreground" />}
          loading={adding}
          disabled={!hasMatches || !ready}
          onPress={onAddToCart}
          size="lg"
        >
          Add to Kroger cart
        </Button>
      ) : null}
    </CardFooter>
  );
}

function PlanHeader({
  connected,
  adding,
  ready,
}: {
  connected: boolean;
  adding: boolean;
  ready: boolean;
}) {
  return (
    <CardHeader className="flex-row items-center gap-2.5 pb-0">
      <View className="size-11 items-center justify-center rounded-full bg-muted">
        <Icon as={ShoppingBasket} className="size-5.5 text-primary" />
      </View>
      <View className="flex-1 gap-0.5">
        <CardTitle>{connected ? "Kroger grocery plan" : "Your grocery plan"}</CardTitle>
        <CardDescription>
          {adding ? "Updating your plan…" : ready ? "Ready to review" : "Plan in progress"}
        </CardDescription>
      </View>
      {ready ? <Badge variant="outline">Ready</Badge> : null}
    </CardHeader>
  );
}

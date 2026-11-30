"use client";

import { TrashIcon } from "@/components/icons";
import { buttonStyles, cn } from "@/components/ui";
import { deleteProductAction } from "./actions";

export function DeleteProductButton({ productId, name }: { productId: string; name: string }) {
  return (
    <form
      action={deleteProductAction}
      onSubmit={(event) => {
        if (!window.confirm(`Remove "${name}" from U7? This cannot be undone.`)) event.preventDefault();
      }}
    >
      <input type="hidden" name="productId" value={productId} />
      <button type="submit" className={cn(buttonStyles.danger, "min-h-10 px-3 py-1.5")}>
        <TrashIcon /> Remove
      </button>
    </form>
  );
}

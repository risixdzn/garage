/**
 * For actions outside a form (a tap on a card, a setting): if saving fails, say
 * so instead of failing silently. Use as `.catch(alertFailure(message))`.
 */
export function alertFailure(message: string) {
  return (error: unknown) => {
    console.error(error);
    alert(message);
  };
}

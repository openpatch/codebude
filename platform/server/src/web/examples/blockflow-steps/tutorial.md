# A fish that swims

You make a fish that swims to and fro in the sea. It takes five steps.

You can move this card by its bar, and fold it with the arrow.

## Start with the flag

Choose **Events** and drag this block into the empty space:

> when ⚑ clicked

## Swim

Choose **Motion** and put this block below the first one:

> move (10) steps

Click on **Run**. The fish jumps a little. Click a few times!

## Again and again

Choose **Control**. Put **forever** around the motion block:

> when ⚑ clicked
> - forever
>   - move (10) steps

Click on **Run**. Does the fish swim to the edge?

## Turn around

Put two more blocks from **Motion** below *move*, still inside **forever**:

> if on edge, bounce
>
> set rotation style (left-right)

Without the second one, the fish swims back upside down. Try it!

## Your turn

- Make the fish faster. Which number do you change?
- Let it say something, with a block from **Looks**.
- Give it a friend: a second sprite.

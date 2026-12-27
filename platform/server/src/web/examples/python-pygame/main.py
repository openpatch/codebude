import random

import pygame

WIDTH, HEIGHT = 480, 360

pygame.init()
screen = pygame.display.set_mode((WIDTH, HEIGHT))
pygame.display.set_caption("Catch the stars")
clock = pygame.time.Clock()
font = pygame.font.Font(None, 32)

basket = pygame.Rect(WIDTH // 2 - 35, HEIGHT - 30, 70, 16)
stars = []
points = 0
lives = 3
next_star = 0

while lives > 0:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            lives = 0

    # the basket follows the arrow keys
    keys = pygame.key.get_pressed()
    if keys[pygame.K_LEFT]:
        basket.x -= 7
    if keys[pygame.K_RIGHT]:
        basket.x += 7
    basket.clamp_ip(screen.get_rect())

    next_star -= 1
    if next_star <= 0:
        stars.append(pygame.Vector2(random.randint(12, WIDTH - 12), -12))
        next_star = max(18, 60 - points)

    for star in stars[:]:
        star.y += 3 + points / 12
        if basket.collidepoint(star.x, star.y + 8):
            stars.remove(star)
            points += 1
        elif star.y > HEIGHT + 12:
            stars.remove(star)
            lives -= 1

    screen.fill("#10243a")
    for star in stars:
        pygame.draw.circle(screen, "#ffd23f", star, 10)
    pygame.draw.rect(screen, "#b5e3d8", basket, border_radius=8)
    screen.blit(font.render(f"Points: {points}   Lives: {lives}", True, "white"), (12, 10))
    pygame.display.flip()
    clock.tick(60)

print("Game over. Points:", points)
pygame.quit()

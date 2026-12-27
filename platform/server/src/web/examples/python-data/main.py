import matplotlib.pyplot as plt
import pandas as pd

table = pd.read_csv("temperatures.csv")
print(table)
print()
print("Mean in the town:    ", round(table["town"].mean(), 1))
print("Mean on the mountain:", round(table["mountain"].mean(), 1))

warmest = table.loc[table["town"].idxmax()]
print("Warmest month:       ", warmest["month"])

plt.plot(table["month"], table["town"], marker="o", color="#007864", label="Town")
plt.plot(table["month"], table["mountain"], marker="o", color="#b45309", label="Mountain")
plt.axhline(0, color="grey", linewidth=0.8)
plt.title("Temperatures of a year")
plt.ylabel("°C")
plt.legend()
plt.show()

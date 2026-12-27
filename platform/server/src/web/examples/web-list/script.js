// The tasks: each has a text, and is done or not.
let tasks = JSON.parse(localStorage.getItem("tasks")) ?? [{ text: "Click me", done: false }];

const form = document.querySelector("#new");
const input = document.querySelector("#text");
const list = document.querySelector("#list");

function show() {
  list.innerHTML = "";
  for (const task of tasks) {
    const item = document.createElement("li");
    item.textContent = task.text;
    item.classList.toggle("done", task.done);
    item.addEventListener("click", () => {
      task.done = !task.done;
      show();
    });
    list.append(item);
  }
  const rest = tasks.filter(task => !task.done).length;
  document.querySelector("#rest").textContent = `${rest} left`;
  localStorage.setItem("tasks", JSON.stringify(tasks));
}

form.addEventListener("submit", event => {
  event.preventDefault(); // stay on this page
  tasks.push({ text: input.value, done: false });
  input.value = "";
  show();
});

show();

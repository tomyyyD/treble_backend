class Node {
  constructor(data) {
    this.data = data;
    this.next = null;
  }
}

class Queue {
  constructor() {
    this.front = null;
    this.rear = null;
    this.size = 0;
  }
  enqueue(data) {
    const newNode = new Node(data);
    if (this.isEmpty()) {
      this.front = newNode;
      this.rear = newNode;
    } else {
      this.rear.next = newNode;
      this.rear = newNode;
    }
    this.size++;
  }
  dequeue() {
    if (this.isEmpty()) {
      return null;
    }
    const removedNode = this.front;
    this.front = this.front.next;
    if (this.front === null) {
      this.rear = null;
    }
    this.size--;
    return removedNode.data;
  }
  remove(predicate) {
    if (this.isEmpty()) {
      return;
    }

    while (this.front && predicate(this.front.data)) {
      this.front = this.front.next;
      this.size--;
    }

    if (this.front === null) {
      this.rear = null;
      return;
    }

    let current = this.front;
    while (current.next) {
      if (predicate(current.next.data)) {
        current.next = current.next.next;
        this.size--;
      } else {
        current = current.next;
      }
    }

    this.rear = current;
    this.rear.next = null;
  }
  peek() {
    if (this.isEmpty()) {
      return null;
    }
    return this.front.data;
  }
  isEmpty() {
    return this.size === 0;
  }
  getSize() {
    return this.size;
  }
  print() {
    let current = this.front;
    const elements = [];
    while (current) {
      elements.push(current.data);
      current = current.next;
    }
    console.log(elements.join(" -> "));
  }
}

module.exports = Queue;

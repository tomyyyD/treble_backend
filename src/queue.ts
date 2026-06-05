class Node<T> {
  data: T;
  next: Node<T> | null;

  constructor(data: T) {
    this.data = data;
    this.next = null;
  }
}

class Queue<T> {
  front: Node<T> | null;
  rear: Node<T> | null;
  size: number;

  constructor() {
    this.front = null;
    this.rear = null;
    this.size = 0;
  }

  enqueue(data: T): void {
    const newNode = new Node(data);
    if (this.isEmpty()) {
      this.front = newNode;
      this.rear = newNode;
    } else {
      this.rear!.next = newNode;
      this.rear = newNode;
    }
    this.size += 1;
  }

  dequeue(): T | null {
    if (this.isEmpty()) {
      return null;
    }

    const removedNode = this.front;
    this.front = this.front!.next;
    if (this.front === null) {
      this.rear = null;
    }
    this.size -= 1;
    return removedNode!.data;
  }

  remove(predicate: (data: T) => boolean): void {
    if (this.isEmpty()) {
      return;
    }

    while (this.front && predicate(this.front.data)) {
      this.front = this.front.next;
      this.size -= 1;
    }

    if (this.front === null) {
      this.rear = null;
      return;
    }

    let current = this.front;
    while (current.next) {
      if (predicate(current.next.data)) {
        current.next = current.next.next;
        this.size -= 1;
      } else {
        current = current.next;
      }
    }

    this.rear = current;
    this.rear.next = null;
  }

  peek(): T | null {
    if (this.isEmpty()) {
      return null;
    }
    return this.front!.data;
  }

  isEmpty(): boolean {
    return this.size === 0;
  }

  getSize(): number {
    return this.size;
  }

  print(): void {
    let current = this.front;
    const elements: T[] = [];
    while (current) {
      elements.push(current.data);
      current = current.next;
    }
    console.log(elements.join(" -> "));
  }
}

export default Queue;

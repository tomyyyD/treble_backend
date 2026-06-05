"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
class Node {
    data;
    next;
    constructor(data) {
        this.data = data;
        this.next = null;
    }
}
class Queue {
    front;
    rear;
    size;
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
        }
        else {
            this.rear.next = newNode;
            this.rear = newNode;
        }
        this.size += 1;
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
        this.size -= 1;
        return removedNode.data;
    }
    remove(predicate) {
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
            }
            else {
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
exports.default = Queue;

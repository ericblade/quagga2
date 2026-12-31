import { createError, ErrorCode } from '../quagga/Exception';

type EventName = string;
type EventCallback = (data: unknown) => void;

interface Subscription {
    async?: boolean;
    callback: EventCallback;
    once?: boolean;
}

interface EventData {
    subscribers: Subscription[];
}

type Events = Record<string, EventData>;

interface EventInterface {
    once(event: EventName, callback: EventCallback, async?: boolean): void;
    publish(eventName: EventName, data?: unknown): void;
    subscribe(event: EventName, callback: EventCallback | Subscription, async?: boolean): void;
    unsubscribe(eventName?: EventName, callback?: EventCallback | Subscription): void;
}

export default (function EventInterface(): EventInterface {
    let events: Events = {};

    function getEvent(eventName: EventName): EventData {
        if (!events[eventName]) {
            events[eventName] = {
                subscribers: [],
            };
        }
        return events[eventName];
    }

    function clearEvents(): void {
        events = {};
    }

    function publishSubscription(subscription: Subscription, data: unknown): void {
        if (subscription.async) {
            setTimeout(() => {
                subscription.callback(data);
            }, 4);
        } else {
            subscription.callback(data);
        }
    }

    function _subscribe(event: EventName, callback: EventCallback | Subscription, async?: boolean): void {
        let subscription;

        if (typeof callback === 'function') {
            subscription = {
                callback,
                async,
            };
        } else {
            subscription = callback;
            if (!subscription.callback) {
                throw createError(ErrorCode.MISSING_CALLBACK, 'Callback was not specified on options');
            }
        }

        getEvent(event).subscribers.push(subscription);
    }

    return {
        subscribe(event: EventName, callback: EventCallback | Subscription, async?: boolean): void {
            return _subscribe(event, callback, async);
        },
        publish(eventName: EventName, data?: unknown): void {
            const event = getEvent(eventName);
            const { subscribers } = event;

            // Publish one-time subscriptions
            subscribers.filter((subscriber) => !!subscriber.once).forEach((subscriber) => {
                publishSubscription(subscriber, data);
            });

            // remove them from the subscriber
            event.subscribers = subscribers.filter((subscriber) => !subscriber.once);

            // publish the rest
            event.subscribers.forEach((subscriber) => {
                publishSubscription(subscriber, data);
            });
        },
        once(event: EventName, callback: EventCallback, async = false): void {
            _subscribe(event, {
                callback,
                async,
                once: true,
            });
        },
        unsubscribe(eventName?: EventName, callback?: EventCallback | Subscription): void {
            if (eventName) {
                const event = getEvent(eventName);
                if (event && callback) {
                    event.subscribers = event.subscribers.filter((subscriber) => subscriber.callback !== callback);
                } else {
                    event.subscribers = [];
                }
            } else {
                clearEvents();
            }
        },
    };
}());

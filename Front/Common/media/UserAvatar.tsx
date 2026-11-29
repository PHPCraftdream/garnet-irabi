import * as React from 'react';
import {AntiHookComponent} from '@react-carburetor/core';
import {UserX} from 'lucide-react';

interface Props {
    name: string;
    avatar?: string | null;
    /** sm → 36px (lists/headers), lg → 80px (profile cards), row → sm with a small top offset (conversation rows). */
    size?: 'sm' | 'lg' | 'row';
    testId?: string;
    /** Blocked account → show a neutral placeholder icon, never the real photo. */
    disabled?: boolean;
}

/** Возвращает заглавную букву слова. */
function initialOf(word: string): string {
    return word[0]?.toUpperCase() || '';
}

/** Собирает инициалы максимум из двух слов. */
function initialsOf(name: string): string {
    return (name || '?')
        .split(' ')
        .map(initialOf)
        .slice(0, 2)
        .join('');
}

/**
 * Shared user avatar: renders the uploaded photo when present, otherwise an
 * initials circle. Same footprint either way (see avatar-circle* CSS).
 */
export class UserAvatar extends AntiHookComponent<Props> {
/** Рисует фото, нейтральную заглушку или инициалы. */
    render() {
        const {name, avatar, size = 'sm', testId, disabled} = this.props;

        if (disabled) {
            return (
                <div
                    className={size === 'lg' ? 'avatar-circle-lg' : size === 'row' ? 'avatar-row-circle' : 'avatar-circle'}
                    data-test-id={testId ? `${testId}-disabled` : undefined}
                    title={name}
                >
                    <UserX size={size === 'lg' ? 36 : 18} aria-hidden="true" />
                </div>
            );
        }

        if (avatar) {
            return (
                <img
                    src={avatar}
                    alt={name}
                    className={size === 'lg' ? 'avatar-circle-lg-img' : size === 'row' ? 'avatar-row-img' : 'avatar-circle-img'}
                    data-test-id={testId}
                />
            );
        }
        return (
            <div
                className={size === 'lg' ? 'avatar-circle-lg' : size === 'row' ? 'avatar-row-circle' : 'avatar-circle'}
                data-test-id={testId ? `${testId}-fallback` : undefined}
            >
                {initialsOf(name)}
            </div>
        );
    }
}

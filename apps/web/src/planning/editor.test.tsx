// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { it, expect } from 'vitest';
import { useEditor } from './shared';
it('replaces only the editor instance whose conflict reload was requested', () => {
  const { result } = renderHook(() => useEditor<string>());
  act(() => result.current.open('Original'));
  const reload = result.current.replace;
  act(() => result.current.replace('Latest'));
  expect(result.current.value).toBe('Latest');
  act(() => result.current.open(undefined));
  act(() => result.current.open('Newer draft'));
  act(() => reload('Late old response'));
  expect(result.current.value).toBe('Newer draft');
});

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

export type PickerOption = { id: number; name: string };

type RelationPickerProps = {
  visible: boolean;
  title: string;
  options: PickerOption[];
  selectedIds: number[];
  onClose: () => void;
  onToggle: (id: number) => void;
};

/** 关联选择器：客户端搜索过滤 + 多选点选（人物↔作品关联编辑共用，与管理端关联编辑弹窗同口径，不做现场新建） */
export function RelationPickerModal({
  visible,
  title,
  options,
  selectedIds,
  onClose,
  onToggle,
}: RelationPickerProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const kw = query.trim().toLowerCase();
  const filtered = kw ? options.filter((o) => o.name.toLowerCase().includes(kw)) : options;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/40" onPress={onClose}>
        <Pressable
          className="max-h-[75%] rounded-t-2xl bg-background pb-4"
          onPress={(e) => e.stopPropagation()}>
          <View className="items-center py-3">
            <Text className="text-[15px] font-semibold text-ink">{title}</Text>
          </View>
          <View className="px-4 pb-2">
            <TextInput
              className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
              placeholder="搜索"
              placeholderTextColor="#9ca3af"
              value={query}
              onChangeText={setQuery}
            />
          </View>
          <ScrollView className="max-h-[420px]">
            {filtered.map((o) => {
              const selected = selectedIds.includes(o.id);
              return (
                <Pressable
                  key={o.id}
                  className="flex-row items-center justify-between px-4 py-3"
                  onPress={() => onToggle(o.id)}>
                  <Text numberOfLines={1} className="min-w-0 flex-1 text-[15px] text-ink">
                    {o.name}
                  </Text>
                  {selected && <Ionicons name="checkmark" size={18} color="#7c5cff" />}
                </Pressable>
              );
            })}
            {!filtered.length && (
              <Text className="px-4 py-6 text-center text-[13px] opacity-50 text-ink">
                没有匹配的选项
              </Text>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

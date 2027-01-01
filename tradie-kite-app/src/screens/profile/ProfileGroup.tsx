import { Group } from '../../components/shared/Group'
import React from 'react'
import { View } from 'react-native'
import { AppText, ListGroup, makeStyles } from '@tradiemate/ui-native'

export function ProfileGroup({ title, children }: React.PropsWithChildren<{ title: string }>) {
  const styles = useStyles()
  return (
    <View style={styles.section}>
      <AppText variant="headline" weight="600" accessibilityRole="header">{title}</AppText>
      <Group flush style={styles.rows}>
        <ListGroup>{children}</ListGroup>
      </Group>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  rows: { paddingHorizontal: t.space.sm },
  section: { gap: t.space.sm },
}))
